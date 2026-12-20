import { bootstrapApplication } from '@angular/platform-browser';
import { loadRuntimeConfig } from '@ip/shared';
import { App } from './app/app';
import { createAppConfig } from './app/app.config';

loadRuntimeConfig('config.json')
  .then((config) => bootstrapApplication(App, createAppConfig(config)))
  .catch((error: unknown) => {
    console.error(error);
    document.body.textContent = 'The Account Console could not start: ' + (error instanceof Error ? error.message : String(error));
  });
