import { initializeApp, getApps, FirebaseApp } from "firebase/app";
import { getFirestore, Firestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAWvlC48A2QBl6OxmMizmjb5ziXabX6pUw",
  authDomain: "jogodavelha-277b5.firebaseapp.com",
  projectId: "jogodavelha-277b5",
  storageBucket: "jogodavelha-277b5.appspot.com",
  messagingSenderId: "481153068724",
  appId: "1:481153068724:web:0eef622fe8f8ca9626b1e1"
};

// Initialize Firebase
let app: FirebaseApp;
if (getApps().length === 0) {
  app = initializeApp(firebaseConfig);
} else {
  app = getApps()[0];
}

const db: Firestore = getFirestore(app);

export { app, db };
