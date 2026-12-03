import type { FirebaseOptions } from 'firebase/app'

/**
 * Настройки проекта Firebase (Project settings → Your apps → Web app → firebaseConfig).
 * Это не секрет: ключ только называет проект, доступ к данным закрывают правила Firestore
 * (каждый читает и пишет лишь users/{свой uid}), а сами данные зашифрованы на устройстве.
 * null — синхронизация выключена, firebase не загружается.
 */
export const firebaseConfig: FirebaseOptions | null = null
