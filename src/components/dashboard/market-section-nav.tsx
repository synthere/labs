'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLanguage } from '@/lib/i18n/language-context';
type NavItem = {
    href: string;
    label: string;
    active: boolean;
};
const baseClass = 'inline-flex items-center border-b-2 px-1 py-3 text-sm font-medium transition-colors';
const inactiveClass = 'border-transparent text-nb-text-muted hover:text-nb-text';
const activeClass = 'border-nb-accent text-nb-text';
export function MarketSectionNav() {
    const pathname = usePathname();
    const { t } = useLanguage();
    const items: NavItem[] = [
        {
            href: '/market/capability/employees',
            label: t('market.employees.title', 'AI Employee Market'),
            active: pathname.startsWith('/market/capability'),
        },
        {
            href: '/product-market',
            label: t('market.product.title', 'Product Market'),
            active: pathname.startsWith('/product-market') || pathname.startsWith('/market/product-market'),
        },
    ];
    return (<div className="mb-6">



      <div className="-mb-px flex flex-wrap gap-5">



        {items.map((item) => (<Link key={item.href} href={item.href} className={`${baseClass} ${item.active ? activeClass : inactiveClass}`}>



            {item.label}



          </Link>))}



      </div>



    </div>);
}
