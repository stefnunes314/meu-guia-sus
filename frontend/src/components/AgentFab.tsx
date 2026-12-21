import { useSession } from "../context/SessionContext";
import { AgentAvatar } from "./AgentAvatar";
import { ChatPanel } from "./ChatPanel";

export function AgentFab() {
  const { chatOpen, openChat, closeChat } = useSession();
  return (
    <>
      {chatOpen && <ChatPanel />}
      <button
        onClick={() => (chatOpen ? closeChat() : openChat())}
        aria-label="Abrir chat com o agente"
        className="fixed bottom-20 right-4 z-50 md:bottom-6 md:right-6 grid h-16 w-16 place-items-center rounded-full border-4 border-white bg-teal-700 shadow-xl transition hover:scale-105"
      >
        <AgentAvatar size={56} />
      </button>
    </>
  );
}
