// Texts shown by the code (toasts, widget contents, statuses): the SDK accepts
// multi-language objects, the core picks the user's language.

/** Build a multi-language object. */
export const msg = (en, fr, de, es) => ({ en, fr, de, es });

export const CONNECTION_LOST = msg(
  'Cannot reach the IntesisHome cloud, check your credentials and connection.',
  'Impossible de joindre le cloud IntesisHome, vérifiez vos identifiants et votre connexion.',
  'Die IntesisHome-Cloud ist nicht erreichbar. Prüfen Sie Zugangsdaten und Verbindung.',
  'No se puede acceder a la nube IntesisHome: compruebe sus credenciales y su conexión.',
);
