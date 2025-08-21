# Firestore Backend Server

This is a **Node.js Express server** designed to collect and log analytics data and user feedback into a **Firestore database**.  
It serves as a backend for a client-side application, such as a **Next.js web app**.

---

## 📋 Prerequisites

Before you begin, ensure you have the following installed:

- [Node.js](https://nodejs.org/) and npm
- Access to the **Mandai-Interactive-app** Firebase project with Firestore enabled
- A **Firebase service account key** (JSON file) from the Mandai-Interactive-app project

---

## ⚙️ Setup Instructions

### 1. Clone the Repository
```bash
git clone https://github.com/YOUR_GITHUB_USERNAME/firestore-backend-server.git
cd firestore-backend-server
2. Configure Firebase Credentials
Navigate to the Firebase Console

Select the Mandai-Interactive-app project

Go to Project settings > Service accounts

Click Generate new private key and download the JSON file

Rename the downloaded file to serviceAccountKey.json and place it in the root directory of this project

3. Set Up Environment Variables
Copy the contents of the .env.example file into a new file named .env in the project's root directory

4. Install Dependencies
bash
Copy
Edit
npm install
🚀 Running the Server
Start the server with:

bash
Copy
Edit
node server.js
📡 API Endpoints
The server provides several endpoints for logging user activity:

POST /api/submit-rating
Logs user feedback (e.g., happy, neutral, sad)

POST /api/itinerary-logs
Tracks user interactions with itinerary selections

POST /api/wayfinding-logs
Logs wayfinding searches to specific destinations

POST /api/general-info-logs
Records clicks on general park information

POST /api/welcome-clicks
Counts the number of times the welcome page is clicked

POST /api/logSession
Logs the duration and features used during a user session