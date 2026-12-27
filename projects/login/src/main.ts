import { bootstrapApplication } from '@angular/platform-browser';
import { initLanguage } from '@ip/shared';
import { appConfig } from './app/app.config';
import { App } from './app/app';

// The application that sent the user here can ask for a language (OpenID Connect ui_locales).
initLanguage(() => import('./fa').then((m) => m.fa), new URLSearchParams(window.location.search).get('ui_locales'))
  .then(() => bootstrapApplication(App, appConfig))
  .catch((err) => console.error(err));
