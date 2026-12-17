import { useSession } from "../context/SessionContext";
import { AgentAvatar } from "./AgentAvatar";
import { ChatPanel } from "./ChatPanel";

export function AgentFab() {
  const { chatOpen, openChat, closeChat, unreadTotal } = useSession();
  return (
    <>
      {chatOpen && <ChatPanel />}
      <button
        onClick={() => (chatOpen ? closeChat() : openChat())}
        aria-label={unreadTotal > 0 ? `Abrir chat com o agente, ${unreadTotal} mensagem nova` : "Abrir chat com o agente"}
        className="fixed bottom-20 right-4 z-50 md:bottom-6 md:right-6 grid h-16 w-16 place-items-center rounded-full border-4 border-white bg-teal-700 shadow-xl transition hover:scale-105"
      >
        <AgentAvatar size={56} />
        {unreadTotal > 0 && !chatOpen && (
          <span className="absolute -right-1 -top-1 grid h-6 min-w-6 place-items-center rounded-full bg-red-600 px-1 text-xs font-bold text-white ring-2 ring-white">
            {unreadTotal}
          </span>
        )}
      </button>
    </>
  );
}
