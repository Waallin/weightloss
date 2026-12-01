/**
 * Kontodokumentets id (`user.email` i appen): gamla konton har e-posten som id,
 * nya konton har Firebase-uid.
 */
export const accountKeyType = (docId: unknown): "email" | "uid" =>
  typeof docId === "string" && docId.includes("@") ? "email" : "uid";

/** Om kontot har en ägare som Firestore-reglerna känner igen. */
export const accountOwnerState = (user: any): "uid" | "claimed" | "missing" =>
  accountKeyType(user?.email) === "uid" ? "uid" : user?.ownerUid ? "claimed" : "missing";
