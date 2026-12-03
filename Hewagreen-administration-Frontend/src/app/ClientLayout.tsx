"use client";

import { QueryClient, QueryClientProvider } from "react-query";
import { ThemeProvider } from "@mui/material/styles";
import { createTheme } from "@mui/material/styles";
import { StyledEngineProvider } from "@mui/styled-engine-sc";
import { Toaster } from "@/components/ui/toaster";
import NextTopLoader from "nextjs-toploader";
import { useState, useEffect, Component, ErrorInfo, ReactNode } from "react";

const theme = createTheme({
  typography: {
    fontFamily: "Montserrat, sans-serif",
  },
});

// Error Boundary to catch rendering errors
interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: "20px", color: "red" }}>
          <h2>Une erreur est survenue</h2>
          <pre style={{ whiteSpace: "pre-wrap" }}>{this.state.error?.message}</pre>
          <button onClick={() => this.setState({ hasError: false, error: undefined })}>
            Réessayer
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

// Providers isolés pour éviter les re-renders inutiles
function Providers({ children }: { children: React.ReactNode }) {
  // Utiliser useState pour créer le QueryClient une seule fois
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000, // 1 minute
        refetchOnWindowFocus: false,
      },
    },
  }));

  return (
    <StyledEngineProvider injectFirst>
      <ThemeProvider theme={theme}>
        <NextTopLoader
          color="#16A34A"
          initialPosition={0.08}
          crawlSpeed={200}
          height={3}
          crawl={true}
          showSpinner={false}
          easing="ease"
          speed={200}
          shadow="0 0 10px #16A34A,0 0 5px #16A34A"
        />
        <QueryClientProvider client={queryClient}>
          <ErrorBoundary>
            {children}
            <Toaster />
          </ErrorBoundary>
        </QueryClientProvider>
      </ThemeProvider>
    </StyledEngineProvider>
  );
}

export default function ClientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <Providers>{children}</Providers>;
}
