import type { ReactNode } from "react";
import { Route, Routes } from "react-router-dom";
import { SessionProvider } from "./context/SessionContext";
import { LoginModal } from "./components/LoginModal";
import { RequireAuth } from "./components/RequireAuth";
import { AgentFab } from "./components/AgentFab";
import { Header } from "./components/Header";
import Home from "./pages/Home";
import WhereToGo from "./pages/WhereToGo";
import Wallet from "./pages/Wallet";

const Page = ({ children }: { children: ReactNode }) => (
  <div className="mx-auto max-w-6xl px-4 pb-32 pt-6">{children}</div>
);

export default function App() {
  return (
    <SessionProvider>
      <div className="min-h-screen bg-gradient-to-b from-sky-50 via-[#f2f8fc] to-slate-50">
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/onde-ir" element={<Page><WhereToGo /></Page>} />
          <Route path="/carteira" element={<Page><RequireAuth reason="Entre para ver sua Carteira Viva e acompanhar o cuidado da sua família."><Wallet /></RequireAuth></Page>} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      </div>
      <AgentFab />
      <LoginModal />
    </SessionProvider>
  );
}
