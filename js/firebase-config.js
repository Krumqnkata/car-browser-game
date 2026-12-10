// Firebase е по желание. Без него играта работи нормално, а класирането и прогресът са само в браузъра.
//
// За онлайн класиране и запазване в облака:
// 1. https://console.firebase.google.com → Add project
// 2. Build → Authentication → Sign-in method: включи Anonymous, Email/Password и Google
// 3. Build → Firestore Database → Create database, после Rules: постави съдържанието на firestore.rules
// 4. Project settings → Your apps → Web (</>) → копирай firebaseConfig и го постави тук вместо null
// 5. Authentication → Settings → Authorized domains: добави krumqnkata.github.io
//
// Тези ключове не са тайна: в уеб приложение те винаги се виждат. Защитата е в firestore.rules.
export const FIREBASE_CONFIG = null;
