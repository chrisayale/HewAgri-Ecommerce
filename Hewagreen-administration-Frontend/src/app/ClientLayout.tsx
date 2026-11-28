"use client";

import { QueryClient, QueryClientProvider } from "react-query";
import { ThemeProvider } from "@mui/material/styles";
import { createTheme } from "@mui/material/styles";
import { StyledEngineProvider } from "@mui/styled-engine-sc";
import { Toaster } from "@/components/ui/toaster";
import NextTopLoader from "nextjs-toploader";
import { useState } from "react";

const theme = createTheme({
  typography: {
    fontFamily: "Montserrat, sans-serif",
  },
});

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
          {children}
          <Toaster />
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
