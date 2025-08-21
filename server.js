// server.js
require('dotenv').config(); 
const express = require('express');
const cors = require('cors');
const admin = require('firebase-admin');

// --- Firebase Admin SDK Initialization ---
try {
    // Ensure the path to your service account key is correct
    const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT_KEY_PATH;
    if (!serviceAccountPath) {
        throw new Error('FIREBASE_SERVICE_ACCOUNT_KEY_PATH is not set in .env');
    }
    const serviceAccount = require(serviceAccountPath);

    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
    console.log('Firebase Admin SDK initialized successfully.');
} catch (error) {
    console.error('Failed to initialize Firebase Admin SDK:', error.message);
    console.error('Please ensure your serviceAccountKey.json path is correct and .env is loaded.');
    process.exit(1); // Exit if Firebase init fails, as server won't function
}

const db = admin.firestore(); // Get a Firestore instance

const app = express();
const PORT = process.env.PORT || 3005; // Use port from .env or default to 3005

// --- Express Middleware ---
// Enable CORS for your Next.js app's origin
app.use(cors({
    origin: 'http://localhost:3001' 
}));
app.use(express.json()); // To parse JSON request bodies

app.post('/api/submit-rating', async (req, res) => {
    const { rating, timestamp } = req.body; // Expect rating and timestamp from the client
    // Basic validation
    if (!rating || !timestamp || typeof rating !== 'string' || typeof timestamp !== 'number') {
        return res.status(400).json({ error: 'Invalid rating data provided.' });
    }
    if (!['happy', 'neutral', 'sad'].includes(rating)) {
        return res.status(400).json({ error: 'Invalid rating value.' });
    }

    const counterRef = db.collection('counters').doc('userIdCounter');
    try {
        let newUserId;
        // 1. Generate the next sequential userId using a transaction
        await db.runTransaction(async (transaction) => {
            const counterDoc = await transaction.get(counterRef);
            let currentVal = 0;

            if (counterDoc.exists) {
                currentVal = counterDoc.data().value;
            }

            newUserId = currentVal + 1; // Assign to outer variable
            transaction.set(counterRef, { value: newUserId }); // Update the counter
        });

        // 2. Prepare the full rating data with the newly generated userId
        const ratingData = {
            userId: newUserId, // The sequential integer ID
            rating: rating,
            timestamp: timestamp,
        };

        // 3. Send the data to the 'ratings' collection in Firestore
        const docRef = await db.collection('ratings').add(ratingData); // Use add() as doc is auto-generated
        console.log(`Rating submitted with sequential userId: ${newUserId}, Firestore Doc ID: ${docRef.id}`);

        res.status(200).json({
            message: 'Feedback submitted successfully!',
            userId: newUserId, // Send the assigned userId back to client
            firestoreDocId: docRef.id // Send the actual Firestore document ID back
        });
        } catch (error) {
        console.error('Error submitting rating or generating userId:', error);
        res.status(500).json({ error: 'Failed to submit feedback.' });
    }
});

// --- /api/itinerary-logs Endpoint ---
app.post('/api/itinerary-logs', async (req, res) => {
    const { eventType, selectedPark, isCustomItinerary, timestamp, aiConfirmation } = req.body;

    // 1. Basic Validation for ItineraryLogEvent
    if (!eventType || !selectedPark || typeof isCustomItinerary === 'undefined' || !timestamp || typeof aiConfirmation === 'undefined' ) {
        return res.status(400).json({ error: 'Invalid itinerary log data provided. Missing eventType, selectedPark, isCustomItinerary, or timestamp.' });
    }
    if (eventType !== 'itinerary_selection') {
        return res.status(400).json({ error: 'Invalid eventType for itinerary logs.' });
    }
    if (typeof selectedPark !== 'string' || typeof isCustomItinerary !== 'boolean' || typeof timestamp !== 'string'|| typeof aiConfirmation !=='boolean') {
        return res.status(400).json({ error: 'Invalid data types for itinerary log fields.' });
    }

    try {
        // Replace non-alphanumeric characters (except space) with underscores, then replace spaces with underscores, and convert to lowercase
        const sanitizedParkName = selectedPark.replace(/[^a-zA-Z0-9\s]/g, '').replace(/\s+/g, '_').toLowerCase();

        // 3. Construct the unique document ID
        const docId = `${sanitizedParkName}--${isCustomItinerary}`;

        // 4. Reference the document in the 'itineraryAnalytics' collection
        const docRef = db.collection('itineraryAnalytics').doc(docId);

        // 5. Atomically increment the selectionCount
        await docRef.set({
            parkName: selectedPark,         // Store original name for readability
            isCustomItinerary: isCustomItinerary, // Store whether the itinerary is custom made or static
            selectionCount: admin.firestore.FieldValue.increment(1), // Increment the counter
            lastSelectedAt: admin.firestore.FieldValue.serverTimestamp(),// Update timestamp on each selection
            aiUsed : aiConfirmation    //Store whether the ai is invloved in the viewd itinerary 
        }, { merge: true }); 


        console.log(`Itinerary log processed: Park="${selectedPark}", Custom=${isCustomItinerary}. Count for "${docId}" incremented.`);
        res.status(200).json({ message: 'Itinerary log successfully processed and count updated.' });

    } catch (error) {
        console.error('Error processing itinerary log:', error);
        res.status(500).json({ error: 'Failed to process itinerary log.' });
    }
});

// --- /api/wayfinding-logs Endpoint ---
app.post('/api/wayfinding-logs', async (req, res) => {
    const { eventType, selectedDestination, aiConfirmation, timestamp } = req.body;

    // 1. Basic Validation for WayfindingLogEvent
    if (!eventType || !selectedDestination || typeof aiConfirmation === 'undefined' || !timestamp) {
        return res.status(400).json({ error: 'Invalid wayfinding log data provided. Missing eventType, selectedDestination, aiConfirmation, or timestamp.' });
    }
    if (eventType !== 'wayfinding_selection') {
        return res.status(400).json({ error: 'Invalid eventType for wayfinding logs.' });
    }
    if (typeof selectedDestination !== 'string' || typeof aiConfirmation !== 'boolean' || typeof timestamp !== 'string') {
        return res.status(400).json({ error: 'Invalid data types for wayfinding log fields.' });
    }

    try {
        // Replace non-alphanumeric characters (except space) with underscores, then replace spaces with underscores, and convert to lowercase
        const sanitizedDestinationName = selectedDestination.replace(/[^a-zA-Z0-9\s]/g, '').replace(/\s+/g, '_').toLowerCase();

        const docId = sanitizedDestinationName; // Using just the destination name for simplicity in counting total usage

        // 4. Reference the document in the 'wayfindingAnalytics' collection
        const docRef = db.collection('wayfindingAnalytics').doc(docId);

        // 5. Atomically increment the selectionCount
        await docRef.set({
            destinationName: selectedDestination, // Store original name for readability
            selectionCount: admin.firestore.FieldValue.increment(1), // Increment the counter
            lastSelectedAt: admin.firestore.FieldValue.serverTimestamp(), // Update timestamp on each selection
            // We can also store the 'aiConfirmation' for the last event, or in a sub-collection
            // For now, let's just log it here for visibility if needed, but the primary docId is just the destination
            lastAiConfirmation: aiConfirmation,
        }, { merge: true });

        console.log(`Wayfinding log processed: Destination="${selectedDestination}". Count for "${docId}" incremented.`);
        res.status(200).json({ message: 'Wayfinding log successfully processed and count updated.' });

    } catch (error) {
        console.error('Error processing wayfinding log:', error);
        res.status(500).json({ error: 'Failed to process wayfinding log.' });
    }
});

// --- /api/general-info-logs Endpoint ---
app.post('/api/general-info-logs', async (req, res) => {
    const { eventType, selectedPark, aiConfirmation, timestamp } = req.body;

    // 1. Basic Validation for GeneralInfoLogEvent
    if (!eventType || !selectedPark || typeof aiConfirmation === 'undefined' || !timestamp) {
        return res.status(400).json({ error: 'Invalid general info log data provided. Missing eventType, selectedPark, aiConfirmation, or timestamp.' });
    }
    if (eventType !== 'general_info_selection') {
        return res.status(400).json({ error: 'Invalid eventType for general info logs.' });
    }
    if (typeof selectedPark !== 'string' || typeof aiConfirmation !== 'boolean' || typeof timestamp !== 'string') {
        return res.status(400).json({ error: 'Invalid data types for general info log fields.' });
    }

    try {
        // Replace non-alphanumeric characters (except space) with underscores, then replace spaces with underscores, and convert to lowercase
        const sanitizedParkName = selectedPark.replace(/[^a-zA-Z0-9\s]/g, '').replace(/\s+/g, '_').toLowerCase();

        // 3. Construct the unique document ID: selected-Park--ai-confirmation
        const docId = `${sanitizedParkName}--${aiConfirmation}`;

        // 4. Reference the document in the 'generalInfoAnalytics' collection
        const docRef = db.collection('generalInfoAnalytics').doc(docId);

        // 5. Atomically increment the selectionCount
        await docRef.set({
            parkName: selectedPark, // Store original name for readability
            aiConfirmation: aiConfirmation, // Store whether AI was involved in this selection
            selectionCount: admin.firestore.FieldValue.increment(1), // Increment the counter
            lastSelectedAt: admin.firestore.FieldValue.serverTimestamp(), // Update timestamp on each selection
        }, { merge: true }); // Use merge: true to update if exists, create if not

        console.log(`General Info log processed: Park="${selectedPark}", AI Confirmed=${aiConfirmation}. Count for "${docId}" incremented.`);
        res.status(200).json({ message: 'General info log successfully processed and count updated.' });

    } catch (error) {
        console.error('Error processing general info log:', error);
        res.status(500).json({ error: 'Failed to process general info log.' });
    }
});

// --- /api/welcome-clicks Endpoint ---
app.post('/api/welcome-clicks', async (req, res) => {
    const { eventType, timestamp } = req.body;

    // Basic Validation
    if (!eventType || !timestamp) {
        return res.status(400).json({ error: 'Invalid welcome click log data provided. Missing eventType or timestamp.' });
    }
    if (eventType !== 'welcome_page_click') {
        return res.status(400).json({ error: 'Invalid eventType for welcome click logs.' });
    }
    if (typeof timestamp !== 'string') {
        return res.status(400).json({ error: 'Invalid data type for timestamp.' });
    }

    try {
        // We'll use a fixed document ID for the welcome page clicks
        const docId = 'welcome_page_analytics';
        const docRef = db.collection('pageAnalytics').doc(docId); // Store in a general 'pageAnalytics' collection

        await docRef.set({
            pageName: 'Welcome Page',
            Number_of_users_clicked: admin.firestore.FieldValue.increment(1), // Increment the counter
            lastClickedAt: admin.firestore.FieldValue.serverTimestamp(), // Update timestamp on each click
        }, { merge: true }); // Use merge: true to update if exists, create if not

        console.log(`Welcome page click processed. Count for "${docId}" incremented.`);
        res.status(200).json({ message: 'Welcome page click log successfully processed and count updated.' });

    } catch (error) {
        console.error('Error processing welcome page click log:', error);
        res.status(500).json({ error: 'Failed to process welcome page click log.' });
    }
});


// --- Basic Test Route (Optional) ---
app.get('/', (req, res) => {
    res.send('User ID Server is running!');
});

// --- Start the Express Server ---
app.listen(PORT, () => {
    console.log(`Express server running on http://localhost:${PORT}`);
});