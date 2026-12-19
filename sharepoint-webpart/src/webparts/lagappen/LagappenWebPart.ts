import { Version } from '@microsoft/sp-core-library';
import {
  type IPropertyPaneConfiguration,
  PropertyPaneChoiceGroup,
  PropertyPaneSlider,
  PropertyPaneTextField
} from '@microsoft/sp-property-pane';
import { BaseClientSideWebPart } from '@microsoft/sp-webpart-base';

import styles from './LagappenWebPart.module.scss';
import * as strings from 'LagappenWebPartStrings';

// Webbdelen visar den publicerade lagappen i en ram (iframe). Den innehåller ingen kopia av appen:
// allt som publiceras till adressen nedan syns direkt här, precis som i Teams-appen och i webbläsaren.
export const DEFAULT_URL = 'https://thh-hockey.github.io/team16-lagappen/#hem';

/** Lagappens adress (ursprung). Bara den får inloggningen. */
const APP_ORIGIN = 'https://thh-hockey.github.io';

/** Resurser webbdelen hämtar token för: Microsoft Graph, lagappens eget API (approllerna) och SharePoint. */
function allowedResource(resource: string): boolean {
  return (
    resource === 'https://graph.microsoft.com' ||
    /^api:\/\/[0-9a-f-]{36}$/i.test(resource) ||
    /^https:\/\/[a-z0-9-]+\.sharepoint\.com$/i.test(resource)
  );
}

export type HeightMode = 'fill' | 'fixed';

export interface ILagappenWebPartProps {
  url: string;
  heightMode: HeightMode;
  height: number;
  bottomMargin: number;
}

const MIN_HEIGHT = 400;

export default class LagappenWebPart extends BaseClientSideWebPart<ILagappenWebPartProps> {
  private _frame: HTMLIFrameElement | undefined;
  private _src: string = '';
  private readonly _onResize = (): void => this._applyHeight();

  // Inloggning åt appen i ramen (SSO). Appen frågar vem som är inloggad och ber om token; webbdelen hämtar dem
  // med SharePoints egen inloggning (behörigheterna godkänns under API-åtkomst i SharePoint administrationscenter).
  // Svar skickas BARA till lagappens egen adress, oavsett vilken adress som står i webbdelens inställningar.
  private readonly _onMessage = (e: MessageEvent): void => {
    const frame = this._frame;
    const win = frame?.contentWindow;
    if (!win || e.source !== win || e.origin !== APP_ORIGIN) return;
    const data = e.data as { type?: string; id?: unknown; resource?: unknown } | null;
    if (data?.type === 'thh-team16:hello') {
      const user = this.context.pageContext.user;
      win.postMessage({ type: 'thh-team16:host', loginHint: user.email || user.loginName, broker: 1 }, APP_ORIGIN);
      return;
    }
    if (data?.type === 'thh-team16:token' && typeof data.id === 'string' && typeof data.resource === 'string') {
      const id = data.id;
      const resource = data.resource;
      const reply = (msg: { token?: string; error?: string }): void =>
        win.postMessage({ type: 'thh-team16:token-result', id, ...msg }, APP_ORIGIN);
      if (!allowedResource(resource)) {
        reply({ error: 'Resursen är inte tillåten.' });
        return;
      }
      this.context.aadTokenProviderFactory
        .getTokenProvider()
        .then((provider) => provider.getToken(resource))
        .then((token) => reply({ token }))
        .catch((err: Error) => reply({ error: err?.message || 'Ingen token.' }));
    }
  };

  protected onInit(): Promise<void> {
    window.addEventListener('resize', this._onResize);
    window.addEventListener('message', this._onMessage);
    return super.onInit();
  }

  public render(): void {
    const url = this._safeUrl(this.properties.url);
    if (!url) {
      this._frame = undefined;
      this._src = '';
      this.domElement.innerHTML = '';
      const msg = document.createElement('div');
      msg.className = styles.message;
      msg.textContent = strings.InvalidUrl;
      this.domElement.appendChild(msg);
      return;
    }

    // Ramen byggs bara om när adressen ändras, så att appen inte laddas om när höjden justeras.
    if (!this._frame || this._src !== url) {
      this.domElement.innerHTML = '';
      const wrap = document.createElement('div');
      wrap.className = styles.lagappen;
      const frame = document.createElement('iframe');
      frame.className = styles.frame;
      frame.src = url;
      frame.title = strings.FrameTitle;
      frame.setAttribute('allow', 'clipboard-write; fullscreen');
      frame.setAttribute('allowfullscreen', 'true');
      frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      wrap.appendChild(frame);
      this.domElement.appendChild(wrap);
      this._frame = frame;
      this._src = url;
    }
    this._applyHeight();
    // Sidan kan fortfarande flytta sig när den ritas klart (sidhuvud, bilder) – räkna om en gång till.
    window.setTimeout(this._onResize, 500);
  }

  /** Bara https-adresser godtas. */
  private _safeUrl(value: string | undefined): string | undefined {
    try {
      const u = new URL((value || '').trim() || DEFAULT_URL);
      return u.protocol === 'https:' ? u.href : undefined;
    } catch {
      return undefined;
    }
  }

  private _applyHeight(): void {
    const frame = this._frame;
    if (!frame) return;
    let h: number;
    if (this.properties.heightMode === 'fixed') {
      h = this.properties.height || 1400;
    } else {
      // "Fyll fönstret": från ramens överkant ner till fönstrets nederkant, oavsett hur långt man rullat.
      const scroller = this._scrollParent(frame);
      const top = frame.getBoundingClientRect().top + (scroller ? scroller.scrollTop : window.scrollY);
      h = window.innerHeight - top - (this.properties.bottomMargin || 0);
    }
    frame.style.height = `${Math.max(MIN_HEIGHT, Math.round(h))}px`;
  }

  private _scrollParent(el: HTMLElement): HTMLElement | undefined {
    let p = el.parentElement;
    while (p && p !== document.body) {
      const oy = getComputedStyle(p).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return p;
      p = p.parentElement;
    }
    return undefined;
  }

  protected onDispose(): void {
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('message', this._onMessage);
    super.onDispose();
  }

  protected get dataVersion(): Version {
    return Version.parse('1.0');
  }

  protected getPropertyPaneConfiguration(): IPropertyPaneConfiguration {
    const fixed = this.properties.heightMode === 'fixed';
    return {
      pages: [
        {
          header: { description: strings.PropertyPaneDescription },
          groups: [
            {
              groupName: strings.BasicGroupName,
              groupFields: [
                PropertyPaneTextField('url', {
                  label: strings.UrlFieldLabel,
                  description: strings.UrlFieldDescription,
                  onGetErrorMessage: (v: string) => (this._safeUrl(v) ? '' : strings.InvalidUrl)
                }),
                PropertyPaneChoiceGroup('heightMode', {
                  label: strings.HeightModeLabel,
                  options: [
                    { key: 'fill', text: strings.HeightModeFill },
                    { key: 'fixed', text: strings.HeightModeFixed }
                  ]
                }),
                fixed
                  ? PropertyPaneSlider('height', { label: strings.HeightLabel, min: MIN_HEIGHT, max: 4000, step: 50 })
                  : PropertyPaneSlider('bottomMargin', { label: strings.BottomMarginLabel, min: 0, max: 300, step: 4 })
              ]
            }
          ]
        }
      ]
    };
  }
}
