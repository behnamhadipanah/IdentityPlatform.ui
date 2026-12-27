import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { TitleStrategy, provideRouter } from '@angular/router';
import { authInterceptor, provideAuth } from '@ip/auth-client';
import { RUNTIME_CONFIG, RuntimeConfig, TranslatedTitleStrategy, languageInterceptor } from '@ip/shared';
import { routes } from './app.routes';

export function createAppConfig(config: RuntimeConfig): ApplicationConfig {
  return {
    providers: [
      provideBrowserGlobalErrorListeners(),
      { provide: RUNTIME_CONFIG, useValue: config },
      provideHttpClient(withInterceptors([languageInterceptor, authInterceptor])),
      provideRouter(routes),
      { provide: TitleStrategy, useExisting: TranslatedTitleStrategy },
      provideAuth(),
    ],
  };
}
