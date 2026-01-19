/**
 * Site configuration with environment variable support.
 * 
 * Configure links via environment variables:
 * - VITE_IMPRESSUM_URL: URL for the Impressum page
 * - VITE_DATENSCHUTZ_URL: URL for the Datenschutz (Privacy Policy) page
 * 
 * Links are only displayed if their corresponding URL is set.
 */

interface FooterLink {
  label: string;
  url: string;
}

function getFooterLinks(): FooterLink[] {
  const links: FooterLink[] = [];

  const impressumUrl = import.meta.env.VITE_IMPRESSUM_URL;
  const datenschutzUrl = import.meta.env.VITE_DATENSCHUTZ_URL;

  if (impressumUrl) {
    links.push({ label: 'Impressum', url: impressumUrl });
  }

  if (datenschutzUrl) {
    links.push({ label: 'Datenschutz', url: datenschutzUrl });
  }

  return links;
}

export const siteConfig = {
  footerLinks: getFooterLinks(),
};
