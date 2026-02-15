"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  ReactNode,
} from "react";

interface ReplyGuyContextType {
  queueCount: number;
  unansweredCount: number;
  decrementQueueCount: () => void;
  decrementUnansweredCount: () => void;
  setQueueCount: (count: number) => void;
  setUnansweredCount: (count: number) => void;
}

const ReplyGuyContext = createContext<ReplyGuyContextType | null>(null);

interface ReplyGuyProviderProps {
  children: ReactNode;
  initialQueueCount?: number;
  initialUnansweredCount?: number;
}

export function ReplyGuyProvider({
  children,
  initialQueueCount = 0,
  initialUnansweredCount = 0,
}: ReplyGuyProviderProps) {
  const [queueCount, setQueueCount] = useState(initialQueueCount);
  const [unansweredCount, setUnansweredCount] = useState(initialUnansweredCount);

  const decrementQueueCount = useCallback(() => {
    setQueueCount((prev) => Math.max(0, prev - 1));
  }, []);

  const decrementUnansweredCount = useCallback(() => {
    setUnansweredCount((prev) => Math.max(0, prev - 1));
  }, []);

  return (
    <ReplyGuyContext.Provider
      value={{
        queueCount,
        unansweredCount,
        decrementQueueCount,
        decrementUnansweredCount,
        setQueueCount,
        setUnansweredCount,
      }}
    >
      {children}
    </ReplyGuyContext.Provider>
  );
}

export function useReplyGuy() {
  const context = useContext(ReplyGuyContext);
  if (!context) {
    throw new Error("useReplyGuy must be used within a ReplyGuyProvider");
  }
  return context;
}
