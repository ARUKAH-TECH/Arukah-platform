export type BrandId = "arukah" | "tech" | "footwear" | "ziva" | "ministry";

export interface Brand {
  id: BrandId;
  name: string;
  logo: {
    src: string;
    width: number;
    height: number;
  };
}

export const brands: Record<BrandId, Brand> = {
  arukah: {
    id: "arukah",
    name: "ZIVARUKAH",
    logo: { src: "/branding/arukah/arukah-logo-transparent.png", width: 1080, height: 720 },
  },
  tech: {
    id: "tech",
    name: "ARUKAH TECH",
    logo: { src: "/branding/tech/arukah-tech-emblem.png", width: 800, height: 800 },
  },
  footwear: {
    id: "footwear",
    name: "ARUKAH CLASSIC",
    // New AC logo from the owner (17 Dec 2026).
    logo: { src: "/branding/classic/arukah-classic-logo.webp", width: 720, height: 720 },
  },
  ziva: {
    id: "ziva",
    name: "ZIVA Special Classes",
    logo: { src: "/branding/ziva/ziva-logo.jpg", width: 272, height: 278 },
  },
  ministry: {
    id: "ministry",
    name: "Repent Online Ministries",
    logo: {
      src: "/branding/ministry/repent-online-ministries-logo-transparent.png",
      width: 988,
      height: 1280,
    },
  },
};

/** The Z and shopping bag from the ZIVARUKAH VENTURES logo (owner, 26 Dec 2026), for small spaces: header, footer, admin. */
export const ZIVARUKAH_ICON = { src: "/branding/arukah/zivarukah-emblem.png", width: 512, height: 512 };

/** ZIVA EXAMINATION CONSULT has its own logo (owner, 2 Jan 2027). The icon is for small sizes, where the full logo cannot be read. */
export const zecLogo = { src: "/branding/zec/zec-logo.png", width: 600, height: 600 };
export const zecIcon = { src: "/branding/zec/zec-icon.png", width: 256, height: 256 };
