import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyABjlztRlj6XSt6AGAUu1-zRI3kXK5TAwU",
  authDomain: "novapay-2ace7.firebaseapp.com",
  projectId: "novapay-2ace7",
  storageBucket: "novapay-2ace7.firebasestorage.app",
  messagingSenderId: "842354299869",
  appId: "1:842354299869:web:d2e487efb94fe2d5b21c34",
  measurementId: "G-VPMGPLFFCN"
};

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);