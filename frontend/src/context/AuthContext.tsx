import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { api } from "@/lib/api";
import type { User } from "@/lib/types";

interface AuthContextValue {
  user: User | null;
  users: User[];
  loading: boolean;
  signInAsDemo: (userId: string) => Promise<User>;
  signInWithPassword: (email: string, password: string) => Promise<User>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    title?: string;
  }) => Promise<User>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const [workspaceUsers, sessionUser] = await Promise.all([
        api.listUsers(),
        api.getSession(),
      ]);
      setUsers(workspaceUsers);
      setUser(sessionUser);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const signInAsDemo = useCallback(async (userId: string) => {
    const signedIn = await api.login(userId);
    setUser(signedIn);
    return signedIn;
  }, []);

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    const signedIn = await api.loginWithPassword(email, password);
    setUser(signedIn);
    return signedIn;
  }, []);

  const register = useCallback(
    async (payload: { name: string; email: string; password: string; title?: string }) => {
      const created = await api.register(payload);
      setUser(created);
      const workspaceUsers = await api.listUsers();
      setUsers(workspaceUsers);
      return created;
    },
    []
  );

  const signOut = useCallback(async () => {
    await api.logout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        users,
        loading,
        signInAsDemo,
        signInWithPassword,
        register,
        signOut,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
