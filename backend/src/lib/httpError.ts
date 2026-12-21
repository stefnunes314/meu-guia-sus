/** Erro com status HTTP: o errorHandler devolve a mensagem para o front. */
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
