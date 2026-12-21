import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MessageBubble, type BubbleData } from "../../src/components/MessageBubble";

const base: BubbleData = { key: "1", author: "AGENTE", text: "A UBS mais perto é o Polo.", createdAt: "2026-12-21T10:00:00Z", serviceType: "UBS" };

describe("MessageBubble: botão para o mapa do site", () => {
  it("resposta do agente com unidade indicada mostra 'Ver no mapa' e avisa o clique", () => {
    const onOpenMap = vi.fn();
    render(<MessageBubble m={base} onOpenMap={onOpenMap} />);
    fireEvent.click(screen.getByRole("button", { name: /Ver no mapa/ }));
    expect(onOpenMap).toHaveBeenCalledTimes(1);
  });

  it("sem unidade indicada não há botão", () => {
    render(<MessageBubble m={{ ...base, serviceType: null }} onOpenMap={() => {}} />);
    expect(screen.queryByRole("button", { name: /Ver no mapa/ })).toBeNull();
  });

  it("mensagem do cidadão nunca ganha o botão", () => {
    render(<MessageBubble m={{ ...base, author: "CIDADAO" }} onOpenMap={() => {}} />);
    expect(screen.queryByRole("button", { name: /Ver no mapa/ })).toBeNull();
  });

  it("sem a função de navegação (por exemplo, mensagem ainda sendo enviada) não mostra o botão", () => {
    render(<MessageBubble m={base} />);
    expect(screen.queryByRole("button", { name: /Ver no mapa/ })).toBeNull();
  });
});
