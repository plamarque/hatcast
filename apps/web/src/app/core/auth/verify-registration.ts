import { sendEmailVerification, type User } from 'firebase/auth'
import { isValidInternalRedirectPath } from '../navigation/post-login-redirect-storage'

export async function verifyRegistration(user: User, target: string | null): Promise<string> {
  const url = new URL('/connexion', location.origin)
  if (target && isValidInternalRedirectPath(target)) url.searchParams.set('returnUrl', target)
  try {
    await sendEmailVerification(user, { url: url.href })
    return 'Vérifie ton adresse avec le lien reçu par e-mail, puis connecte-toi. Pour recevoir un autre lien, reconnecte-toi.'
  } catch {
    return 'Envoi du lien de vérification impossible. Réessaie depuis la connexion dans quelques minutes.'
  }
}
