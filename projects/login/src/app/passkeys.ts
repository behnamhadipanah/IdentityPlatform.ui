import { PasskeyPrompt } from './login-api';

function toB64u(buffer: ArrayBuffer | null): string {
  if (!buffer) {
    return '';
  }
  const bytes = new Uint8Array(buffer);
  let text = '';
  for (const byte of bytes) {
    text += String.fromCharCode(byte);
  }
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64u(text: string): ArrayBuffer {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

type Descriptor = { id: string; type: string; transports?: string[] };

export function passkeysSupported(): boolean {
  return typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials;
}

/**
 * Runs the WebAuthn ceremony the server prepared and returns the JSON the server expects in passkey_response
 * (same shape as the built-in pages' passkeys.js). Rejects when the user cancels or the browser refuses.
 */
export async function runPasskeyCeremony(prompt: PasskeyPrompt): Promise<string> {
  const options = structuredClone(prompt.options) as Record<string, unknown>;
  options['challenge'] = fromB64u(options['challenge'] as string);
  if (prompt.ceremony === 'create') {
    const user = options['user'] as { id: string | ArrayBuffer };
    user.id = fromB64u(user.id as string);
    options['excludeCredentials'] = ((options['excludeCredentials'] as Descriptor[] | undefined) ?? []).map((c) => ({ ...c, id: fromB64u(c.id) }));
    const credential = (await navigator.credentials.create({ publicKey: options as unknown as PublicKeyCredentialCreationOptions })) as PublicKeyCredential;
    const response = credential.response as AuthenticatorAttestationResponse;
    return JSON.stringify({
      id: credential.id,
      rawId: toB64u(credential.rawId),
      type: credential.type,
      clientExtensionResults: credential.getClientExtensionResults(),
      response: {
        attestationObject: toB64u(response.attestationObject),
        clientDataJSON: toB64u(response.clientDataJSON),
        transports: response.getTransports ? response.getTransports() : [],
      },
    });
  }

  options['allowCredentials'] = ((options['allowCredentials'] as Descriptor[] | undefined) ?? []).map((c) => ({ ...c, id: fromB64u(c.id) }));
  const credential = (await navigator.credentials.get({ publicKey: options as unknown as PublicKeyCredentialRequestOptions })) as PublicKeyCredential;
  const response = credential.response as AuthenticatorAssertionResponse;
  return JSON.stringify({
    id: credential.id,
    rawId: toB64u(credential.rawId),
    type: credential.type,
    clientExtensionResults: credential.getClientExtensionResults(),
    response: {
      authenticatorData: toB64u(response.authenticatorData),
      clientDataJSON: toB64u(response.clientDataJSON),
      signature: toB64u(response.signature),
      userHandle: response.userHandle ? toB64u(response.userHandle) : null,
    },
  });
}
