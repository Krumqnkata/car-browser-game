// Firebase за онлайн класиране, вход и запазване в облака.
//
// Настройки в https://console.firebase.google.com (проект car-game-1269a):
// - Authentication → Sign-in method: включени Anonymous, Email/Password и Google
// - Firestore Database: правилата от firestore.rules
// - Authentication → Settings → Authorized domains: krumqnkata.github.io
//
// Тези ключове не са тайна: в уеб приложение те винаги се виждат. Защитата е в firestore.rules.
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyA3bbWYx8NEigNLSbN-v2WGasOwsdZOC9o',
  authDomain: 'car-game-1269a.firebaseapp.com',
  projectId: 'car-game-1269a',
  storageBucket: 'car-game-1269a.firebasestorage.app',
  messagingSenderId: '83401640555',
  appId: '1:83401640555:web:8c0e7bd8cae77b23443f2e',
};
