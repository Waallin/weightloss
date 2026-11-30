import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Application from "expo-application";
import * as Device from "expo-device";
import { collection, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { getDownloadURL, ref as storageRef, uploadBytes } from "firebase/storage";
import { auth, database, storage } from "./firebaseConfig";
import usePremiumStore from "../stores/usePremiumStore";

export type FeedbackType = "bug" | "idea" | "other";

export const FEEDBACK_MIN_LENGTH = 10;
export const FEEDBACK_MAX_LENGTH = 2000;
export const FEEDBACK_EMAIL_MAX_LENGTH = 200;
const TIMEOUT_MS = 15000;

export const isValidEmail = (email: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

interface SubmitFeedbackInput {
  type: FeedbackType;
  message: string;
  email?: string;
  /** Dokument-id i `users/` (heter `user.email` i resten av appen) */
  userId?: string | null;
  screenshotUri?: string | null;
}

export interface SubmitFeedbackResult {
  id: string;
  hasScreenshot: boolean;
  screenshotFailed: boolean;
}

const withTimeout = <T,>(promise: Promise<T>, ms = TIMEOUT_MS) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });

/** fetch().blob() är opålitligt i React Native, XHR ger en blob som Firebase kan ladda upp. */
const uriToBlob = (uri: string) =>
  new Promise<Blob>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.onload = () => resolve(xhr.response);
    xhr.onerror = () => reject(new Error("blob-failed"));
    xhr.responseType = "blob";
    xhr.open("GET", uri, true);
    xhr.send(null);
  });

const uploadScreenshot = async (id: string, uri: string) => {
  const blob = await uriToBlob(uri);
  try {
    const ref = storageRef(storage, `feedback/${id}.jpg`);
    await uploadBytes(ref, blob, { contentType: "image/jpeg" });
    return await getDownloadURL(ref);
  } finally {
    (blob as any).close?.();
  }
};

const getLocale = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale ?? null;
  } catch {
    return null;
  }
};

/**
 * Sparar feedback i Firestore `feedback/{id}`. Skärmdumpen laddas upp till Storage
 * `feedback/{id}.jpg` först. Misslyckas uppladdningen skickas texten ändå.
 * Kastar om själva posten inte kunde sparas.
 */
export const submitFeedback = async ({
  type,
  message,
  email,
  userId,
  screenshotUri,
}: SubmitFeedbackInput): Promise<SubmitFeedbackResult> => {
  const ref = doc(collection(database, "feedback"));

  let screenshotUrl: string | null = null;
  let screenshotFailed = false;
  if (screenshotUri) {
    try {
      screenshotUrl = await withTimeout(uploadScreenshot(ref.id, screenshotUri));
    } catch (error) {
      console.log("Feedback screenshot upload failed:", error);
      screenshotFailed = true;
    }
  }

  const trimmedEmail = email?.trim();
  await withTimeout(
    setDoc(ref, {
      type,
      message: message.trim().slice(0, FEEDBACK_MAX_LENGTH),
      email: trimmedEmail ? trimmedEmail.slice(0, FEEDBACK_EMAIL_MAX_LENGTH) : null,
      userId: userId ?? null,
      authUid: auth.currentUser?.uid ?? null,
      appVersion: Constants.expoConfig?.version ?? null,
      buildNumber: Application.nativeBuildVersion ?? null,
      platform: Platform.OS,
      osVersion: String(Platform.Version),
      deviceModel: Device.modelName ?? null,
      locale: getLocale(),
      isPremium: usePremiumStore.getState().isPremium,
      screenshotUrl,
      screenshotFailed,
      status: "new",
      createdAt: serverTimestamp(),
    }),
  );

  return { id: ref.id, hasScreenshot: !!screenshotUrl, screenshotFailed };
};
