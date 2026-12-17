export interface NavLink {
  label: string;
  href: string;
}

export const mainNav: NavLink[] = [
  { label: "Home", href: "/#top" },
  { label: "About", href: "/about" },
  { label: "Projects", href: "/projects" },
  { label: "Articles", href: "/articles" },
  { label: "Programmes", href: "/programmes" },
  { label: "Ministry", href: "/ministry" },
  { label: "R.O.M Bible Guide", href: "/bible" },
  { label: "Contact", href: "/contact" },
];

export const businessNav: NavLink[] = [
  { label: "ARUKAH TECH", href: "/tech" },
  { label: "ARUKAH CLASSIC", href: "/classic" },
  { label: "ZIVA Special Classes", href: "/ziva" },
  { label: "ZIVA Learning app", href: "/literacy" },
  { label: "ZIVA Examination Consult (ZEC) 🆕", href: "/zec" },
  { label: "ZIVARUKAH BOOKS", href: "/books" },
];
