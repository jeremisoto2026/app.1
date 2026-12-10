jest.mock("../firebase", () => ({ auth: {}, db: {} }));
jest.mock("firebase/auth", () => ({
  GoogleAuthProvider: jest.fn(),
  signInWithPopup: jest.fn(),
  createUserWithEmailAndPassword: jest.fn(),
  signInWithEmailAndPassword: jest.fn(),
  sendPasswordResetEmail: jest.fn(),
  onAuthStateChanged: jest.fn(),
  signOut: jest.fn(),
  updateProfile: jest.fn(),
}));
jest.mock("firebase/firestore", () => ({
  doc: jest.fn((db, collection, id) => ({ path: collection + "/" + id })),
  getDoc: jest.fn(),
  setDoc: jest.fn(),
  serverTimestamp: jest.fn(() => "SERVER_TIMESTAMP"),
}));

const firestore = require("firebase/firestore");
const { ensureUserProfile } = require("./AuthContext");

const firebaseUser = {
  uid: "user-1",
  email: "user@example.test",
  displayName: "Ana María López",
  photoURL: "",
};

describe("ensureUserProfile", () => {
  beforeEach(() => {
    firestore.doc.mockImplementation((db, collection, id) => ({ path: collection + "/" + id }));
    firestore.serverTimestamp.mockImplementation(() => "SERVER_TIMESTAMP");
    firestore.setDoc.mockResolvedValue(undefined);
  });

  test("creates a free profile when the account has none", async () => {
    firestore.getDoc.mockResolvedValue({ exists: () => false });

    await ensureUserProfile(firebaseUser);

    expect(firestore.setDoc).toHaveBeenCalledWith({ path: "users/user-1" }, {
      uid: "user-1",
      email: "user@example.test",
      nombre: "Ana",
      apellido: "María López",
      photoURL: "",
      plan: "free",
      exportsUsed: 0,
      ordersUsed: 0,
      movementsUsed: 0,
      createdAt: "SERVER_TIMESTAMP",
    });
  });

  test("uses the names typed at sign-up over the Auth display name", async () => {
    firestore.getDoc.mockResolvedValue({ exists: () => false });

    await ensureUserProfile({ ...firebaseUser, displayName: null }, { firstName: "Luis", lastName: "Pérez" });

    expect(firestore.setDoc.mock.calls[0][1]).toMatchObject({ nombre: "Luis", apellido: "Pérez" });
  });

  test("never overwrites an existing profile", async () => {
    firestore.getDoc.mockResolvedValue({ exists: () => true, data: () => ({ plan: "pro" }) });

    await ensureUserProfile(firebaseUser);

    expect(firestore.setDoc).not.toHaveBeenCalled();
  });
});
