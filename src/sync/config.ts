import type { FirebaseOptions } from 'firebase/app'

/**
 * Настройки проекта Firebase (Project settings → Your apps → Web app → firebaseConfig).
 * Это не секрет: ключ только называет проект, доступ к данным закрывают правила Firestore
 * (каждый читает и пишет лишь users/{свой uid}), а сами данные зашифрованы на устройстве.
 * null — синхронизация выключена, firebase не загружается.
 */
export const firebaseConfig: FirebaseOptions | null = {
  apiKey: 'AIzaSyD3NXIsPiE6d-GhFcLIfEtTFWPMVLmhwVE',
  authDomain: 'money-tracker-2daf5.firebaseapp.com',
  projectId: 'money-tracker-2daf5',
  storageBucket: 'money-tracker-2daf5.firebasestorage.app',
  messagingSenderId: '982483630974',
  appId: '1:982483630974:web:cb6d1c651f37b33bd9912f',
}
