// Онлайн класиране и запазване в облака чрез Firebase. Включва се само ако има firebase-config.js.
import { FIREBASE_CONFIG } from './firebase-config.js';

const V = '13.5.0';
const CDN = `https://www.gstatic.com/firebasejs/${V}`;
let fb = null;

export const online = {
  enabled: !!(FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey),
  ready: false,
  user: null,
  error: null,
};

export async function initOnline() {
  if (!online.enabled) return false;
  try {
    const [app, auth, fs] = await Promise.all([
      import(`${CDN}/firebase-app.js`),
      import(`${CDN}/firebase-auth.js`),
      import(`${CDN}/firebase-firestore.js`),
    ]);
    const a = app.initializeApp(FIREBASE_CONFIG);
    fb = { auth, fs, a: auth.getAuth(a), db: fs.getFirestore(a) };
    await fb.a.authStateReady?.();
    // анонимен вход, ако е включен в конзолата; без него класирането пак се чете
    if (!fb.a.currentUser) {
      try {
        await auth.signInAnonymously(fb.a);
      } catch (err) {
        online.anonError = err.code;
      }
    }
    online.user = fb.a.currentUser;
    online.ready = true;
    return true;
  } catch (err) {
    online.error = err;
    console.warn('Firebase не тръгна:', err);
    return false;
  }
}

export const isGoogleUser = () => !!online.user && !online.user.isAnonymous;

// Вход с Google, за да е един и същи прогресът на всички устройства
export async function signInGoogle() {
  if (!fb) return null;
  const provider = new fb.auth.GoogleAuthProvider();
  try {
    if (fb.a.currentUser?.isAnonymous) {
      try {
        await fb.auth.linkWithPopup(fb.a.currentUser, provider);
      } catch (err) {
        // този Google акаунт вече има запис: влизаме в него
        if (err.code === 'auth/credential-already-in-use') await fb.auth.signInWithPopup(fb.a, provider);
        else throw err;
      }
    } else await fb.auth.signInWithPopup(fb.a, provider);
    online.user = fb.a.currentUser;
    return online.user;
  } catch (err) {
    console.warn('Входът с Google не стана:', err);
    return null;
  }
}

// Вход с имейл и парола. При регистрация анонимният прогрес се прехвърля към новия акаунт.
const AUTH_ERRORS = {
  'auth/invalid-email': 'Невалиден имейл.',
  'auth/missing-password': 'Въведи парола.',
  'auth/weak-password': 'Паролата трябва да е поне 6 знака.',
  'auth/email-already-in-use': 'Има акаунт с този имейл. Влез вместо да се регистрираш.',
  'auth/invalid-credential': 'Грешен имейл или парола.',
  'auth/wrong-password': 'Грешна парола.',
  'auth/user-not-found': 'Няма акаунт с този имейл.',
  'auth/too-many-requests': 'Много опити. Пробвай след малко.',
  'auth/operation-not-allowed': 'Входът с имейл не е включен във Firebase.',
};
const authError = (err) => AUTH_ERRORS[err?.code] || 'Нещо се обърка. Пробвай пак.';

export async function registerEmail(email, password, name) {
  if (!fb) return { error: 'Няма връзка с Firebase.' };
  try {
    const cred = fb.auth.EmailAuthProvider.credential(email, password);
    if (fb.a.currentUser?.isAnonymous) await fb.auth.linkWithCredential(fb.a.currentUser, cred);
    else await fb.auth.createUserWithEmailAndPassword(fb.a, email, password);
    if (name) await fb.auth.updateProfile(fb.a.currentUser, { displayName: name }).catch(() => {});
    online.user = fb.a.currentUser;
    return { user: online.user };
  } catch (err) {
    return { error: authError(err) };
  }
}

export async function signInEmail(email, password) {
  if (!fb) return { error: 'Няма връзка с Firebase.' };
  try {
    await fb.auth.signInWithEmailAndPassword(fb.a, email, password);
    online.user = fb.a.currentUser;
    return { user: online.user };
  } catch (err) {
    return { error: authError(err) };
  }
}

export async function resetPassword(email) {
  if (!fb) return { error: 'Няма връзка с Firebase.' };
  try {
    await fb.auth.sendPasswordResetEmail(fb.a, email);
    return {};
  } catch (err) {
    return { error: authError(err) };
  }
}

export async function signOutUser() {
  if (!fb) return;
  await fb.auth.signOut(fb.a);
  try {
    await fb.auth.signInAnonymously(fb.a);
  } catch {}
  online.user = fb.a.currentUser;
}

export const accountLabel = () => (online.user && !online.user.isAnonymous ? online.user.email || online.user.displayName || 'Google' : null);

export async function submitScore(mode, entry) {
  if (!online.ready || !online.user) return;
  const { fs, db } = fb;
  const ref = fs.doc(db, 'leaderboard', mode, 'entries', online.user.uid);
  try {
    const snap = await fs.getDoc(ref);
    if (snap.exists() && snap.data().score >= entry.score) return;
    await fs.setDoc(ref, { name: entry.name.slice(0, 20), score: Math.floor(entry.score), dist: Math.round(entry.dist), car: entry.car, map: entry.map, at: fs.serverTimestamp() });
  } catch (err) {
    console.warn('Резултатът не се записа онлайн:', err);
  }
}

export async function topScores(mode, n = 10) {
  if (!online.ready) return null;
  const { fs, db } = fb;
  try {
    const q = fs.query(fs.collection(db, 'leaderboard', mode, 'entries'), fs.orderBy('score', 'desc'), fs.limit(n));
    const snap = await fs.getDocs(q);
    return snap.docs.map((d) => ({ ...d.data(), me: d.id === online.user?.uid }));
  } catch (err) {
    console.warn('Класирането не се зареди:', err);
    return null;
  }
}

export async function saveCloud(profile) {
  if (!online.ready || !online.user) return;
  const { fs, db } = fb;
  try {
    await fs.setDoc(fs.doc(db, 'saves', online.user.uid), { profile: JSON.stringify(profile), at: fs.serverTimestamp() });
    online.lastSave = Date.now();
  } catch (err) {
    console.warn('Облачното запазване не стана:', err);
  }
}

export async function loadCloud() {
  if (!online.ready || !online.user) return null;
  const { fs, db } = fb;
  try {
    const snap = await fs.getDoc(fs.doc(db, 'saves', online.user.uid));
    if (!snap.exists()) return null;
    online.lastSave = snap.data().at?.toMillis?.() || Date.now();
    return JSON.parse(snap.data().profile);
  } catch {
    return null;
  }
}


// Кратко описание на акаунта за интерфейса
export function accountInfo() {
  const u = online.user;
  if (!u || u.isAnonymous) return null;
  const google = u.providerData?.some((p) => p.providerId === 'google.com');
  return { email: u.email || '', name: u.displayName || '', provider: google ? 'Google' : 'имейл и парола', photo: u.photoURL || null, lastSave: online.lastSave || null };
}