import { OAuth2Client } from "google-auth-library";
import { AuthConfigError, AuthError, type GoogleIdentityVerifier } from "../use-cases/ports.js";

type IdTokenClient = Pick<OAuth2Client, "verifyIdToken">;

/**
 * Valida o ID token do Google (assinatura, validade, emissor e público) com a biblioteca oficial.
 * O `audience` precisa ser o nosso GOOGLE_CLIENT_ID: um token emitido para outro app é recusado.
 */
export function createGoogleVerifier(clientId: string, client: IdTokenClient = new OAuth2Client()): GoogleIdentityVerifier {
  return {
    async verify(credential) {
      if (!clientId) throw new AuthConfigError();

      let payload;
      try {
        const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
        payload = ticket.getPayload();
      } catch {
        throw new AuthError();
      }

      // Só aceita e-mail que o Google já confirmou.
      if (!payload?.sub || !payload.email || payload.email_verified !== true) throw new AuthError();

      return {
        sub: payload.sub,
        email: payload.email,
        name: payload.name?.trim() || payload.email.split("@")[0],
        picture: payload.picture ?? null,
      };
    },
  };
}
