import type { NGO } from '@/lib/types';

// Registration numbers are shown in Arabic-Indic numerals, matching how
// they'd render in the primary (Arabic) UI.
export const ngos: NGO[] = [
  {
    id: 'ngo-misr-el-kheir',
    name: 'مصر الخير',
    nameEn: 'Misr El Kheir',
    registrationNo: '٢٠٠٧-١٤٥',
    logoUrl: 'https://placehold.co/200x200?text=Misr+El+Kheir',
    verified: true,
  },
  {
    id: 'ngo-resala',
    name: 'جمعية رسالة',
    nameEn: 'Resala',
    registrationNo: '٢٠٠٠-٣٢١',
    logoUrl: 'https://placehold.co/200x200?text=Resala',
    verified: true,
  },
  {
    id: 'ngo-magdi-yacoub',
    name: 'مؤسسة مجدي يعقوب لجراحة القلب',
    nameEn: 'Magdi Yacoub Heart Foundation',
    registrationNo: '٢٠٠٨-٥٧',
    logoUrl: 'https://placehold.co/200x200?text=Magdi+Yacoub',
    verified: true,
  },
  {
    id: 'ngo-orman',
    name: 'جمعية أورمان',
    nameEn: 'Orman',
    registrationNo: '٢٠٠٨-٩١',
    logoUrl: 'https://placehold.co/200x200?text=Orman',
    verified: true,
  },
];
