import { ReactNode, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { useWallet } from '@/hooks/useWallet';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  Home, 
  ShoppingCart,
  ClipboardList, 
  User, 
  LogOut,
  Store,
  Menu as MenuIcon,
  BarChart3,
  Users,
  Settings,
  RotateCcw,
  MapPin,
  Wallet,
  Coins,
  Sparkles,
  BellRing,
  MoreHorizontal
} from 'lucide-react';
import { UserRole } from '@/types/auth';
import { NotificationBell } from '@/components/NotificationBell';
import { MerchantOrderStatus } from '@/components/restaurant/MerchantOrderStatus';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { useMyRestaurant } from '@/hooks/useMenuManagement';
import { merchantTerms } from '@/lib/merchantTerms';

interface NavItem {
  label: string;
  href: string;
  icon: ReactNode;
  activeIcon?: ReactNode;
}

const NAV_ITEMS: Record<UserRole, NavItem[]> = {
  customer: [
    { label: 'Home', href: '/customer', icon: <Home className="w-5 h-5" /> },
    { label: 'Orders', href: '/customer/orders', icon: <ClipboardList className="w-5 h-5" /> },
    { label: 'Coins', href: '/customer/coins', icon: <Coins className="w-5 h-5" /> },
    { label: 'Profile', href: '/customer/profile', icon: <User className="w-5 h-5" /> },
  ],
  restaurant: [
    { label: 'Home', href: '/restaurant', icon: <Home className="w-5 h-5" /> },
    { label: 'Orders', href: '/restaurant/orders', icon: <ClipboardList className="w-5 h-5" /> },
    { label: 'Menu', href: '/restaurant/menu', icon: <MenuIcon className="w-5 h-5" /> },
    { label: 'More', href: '/restaurant/more', icon: <MoreHorizontal className="w-5 h-5" /> },
  ],
  staff: [],
  admin: [
    { label: 'Overview', href: '/admin', icon: <BarChart3 className="w-5 h-5" /> },
    { label: 'Users', href: '/admin/users', icon: <Users className="w-5 h-5" /> },
    { label: 'Restaurants', href: '/admin/restaurants', icon: <Store className="w-5 h-5" /> },
    { label: 'Menus', href: '/admin/menu', icon: <MenuIcon className="w-5 h-5" /> },
    { label: 'Orders', href: '/admin/orders', icon: <ClipboardList className="w-5 h-5" /> },
    { label: 'Payouts', href: '/admin/payouts', icon: <Wallet className="w-5 h-5" /> },
    { label: 'Refunds', href: '/admin/refunds', icon: <RotateCcw className="w-5 h-5" /> },
    { label: 'Requested Areas', href: '/admin/requests', icon: <MapPin className="w-5 h-5" /> },
  ],
};

interface DashboardLayoutProps {
  children: ReactNode;
  headerLeft?: ReactNode;
}

export function DashboardLayout({ children, headerLeft }: DashboardLayoutProps) {
  const { user, logout } = useAuth();
  const { totalItems } = useCart();
  const { data: wallet } = useWallet();
  const location = useLocation();
  const [dismissNotificationsPrompt, setDismissNotificationsPrompt] = useState(false);
  const {
    permissionPromptCopy,
    requestPermission,
    shouldPromptForPermission,
    shouldShowBlockedNotice,
  } = usePushNotifications();

  const { data: myRestaurant } = useMyRestaurant();

  if (!user) return null;

  const catalogLabel = merchantTerms((myRestaurant as any)?.merchant_type).catalog;
  const navItems = NAV_ITEMS[user.role].map(i => (user.role === 'restaurant' && i.href === '/restaurant/menu' ? { ...i, label: catalogLabel } : i));
  const isCustomer = user.role === 'customer';
  const isRestaurant = user.role === 'restaurant';
  const notificationSettingsHref =
    user.role === 'customer'
      ? '/customer/notification-settings'
      : user.role === 'restaurant'
        ? '/restaurant/notification-settings'
        : null;
  const showNotificationPrompt = !dismissNotificationsPrompt && shouldPromptForPermission;
  const showBlockedNotice = !dismissNotificationsPrompt && shouldShowBlockedNotice;

  const handleEnableNotifications = async () => {
    const nextPermission = await requestPermission();
    if (nextPermission === 'granted') {
      setDismissNotificationsPrompt(true);
    }
  };

  return (
    <div className={cn('min-h-screen bg-background relative', isRestaurant && 'restaurant-theme')}>
      <div className="fixed inset-0 bg-dot-pattern opacity-[0.12] pointer-events-none z-0" />

      <header className="sticky top-0 z-50 border-b border-border/80 glass-strong">
        <div className={cn('container flex items-center justify-between gap-2 sm:gap-3', isRestaurant ? 'h-[4.5rem]' : 'h-16')}>
          <div className="min-w-0 flex-1">
            {isRestaurant ? (
              <Link to="/restaurant" className="flex min-w-0 items-center gap-2.5" aria-label={`${myRestaurant?.name || 'Your outlet'} home`}>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-base font-bold text-primary-foreground">
                  {(myRestaurant?.name || 'M').trim().charAt(0).toUpperCase()}
                </span>
                <span className="min-w-0">
                  <span className="line-clamp-2 break-words text-sm font-bold leading-tight sm:text-base" title={myRestaurant?.name || 'Your outlet'}>
                    {myRestaurant?.name || 'Your outlet'}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {(myRestaurant as any)?.area || (myRestaurant as any)?.city || 'Merchant workspace'}
                  </span>
                </span>
              </Link>
            ) : headerLeft}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {isCustomer && (
              <Link to="/customer/coins" className="hidden sm:flex items-center gap-2 px-3.5 py-2 rounded-full bg-card border border-border shadow-soft mr-1">
                <span className="w-7 h-7 rounded-full gradient-coin flex items-center justify-center glow-coin">
                  <Sparkles className="w-3.5 h-3.5 text-primary-foreground" />
                </span>
                <span className="text-xs font-bold text-foreground">{wallet?.total_coins || 0} pts</span>
              </Link>
            )}

            {isCustomer && (
              <Link to="/customer/cart" className="relative">
                <Button variant="ghost" size="icon" className="rounded-2xl h-10 w-10 bg-card/70 hover:bg-card shadow-soft">
                  <ShoppingCart className="w-4.5 h-4.5" />
                  {totalItems > 0 && (
                    <Badge className="absolute -top-1 -right-1 h-5 min-w-5 px-1.5 flex items-center justify-center text-[10px] gradient-primary border-0 shadow-soft">
                      {totalItems}
                    </Badge>
                  )}
                </Button>
              </Link>
            )}
            {isRestaurant && <MerchantOrderStatus />}
            <NotificationBell />
          </div>
        </div>
      </header>

      <div className="flex relative z-10">
        <aside className="hidden md:flex w-60 flex-col border-r border-border/70 bg-sidebar/80 min-h-[calc(100vh-4rem)] p-4 justify-between">
          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const isActive = location.pathname === item.href || (item.href === '/restaurant/more' && ['/restaurant/settings', '/restaurant/payouts', '/restaurant/notifications', '/restaurant/notification-settings', '/restaurant/coin-studio'].some(path => location.pathname.startsWith(path)));
              return (
                <Link
                  key={item.href + item.label}
                  to={item.href}
                  className={cn(
                    'flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-medium transition-all duration-200',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-soft'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  )}
                >
                  {item.icon}
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {!isCustomer && (
            <button
              onClick={logout}
              className="flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-medium text-destructive hover:bg-destructive/10 transition-all duration-200 mt-4"
            >
              <LogOut className="w-5 h-5" />
              Log Out
            </button>
          )}
        </aside>

        <main className="flex-1 min-w-0 overflow-x-hidden p-4 md:p-6 lg:p-8 pb-24 md:pb-8">
          <div className="animate-fade-in max-w-full space-y-4">
            {(showNotificationPrompt || showBlockedNotice) && (
              <div className="rounded-3xl border border-border bg-card p-4 shadow-soft">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-muted flex items-center justify-center shrink-0">
                      <BellRing className="w-4.5 h-4.5 text-primary" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-semibold">
                        {showBlockedNotice ? 'Browser notifications are blocked' : 'Turn on browser notifications'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {showBlockedNotice
                          ? 'Enable notifications in your browser settings to keep receiving important updates.'
                          : permissionPromptCopy}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDismissNotificationsPrompt(true)}
                      className="rounded-full"
                    >
                      {showBlockedNotice ? 'Dismiss' : 'Not now'}
                    </Button>

                    {showNotificationPrompt && (
                      <Button size="sm" onClick={handleEnableNotifications} className="rounded-full">
                        Enable now
                      </Button>
                    )}

                    {showBlockedNotice && notificationSettingsHref && (
                      <Link
                        to={notificationSettingsHref}
                        className="inline-flex items-center justify-center rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft transition-opacity hover:opacity-90"
                      >
                        Notification settings
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            )}

            {children}
          </div>
        </main>
      </div>

      <nav className="md:hidden fixed bottom-0 left-0 right-0 border-t border-border/80 glass-strong z-50 safe-area-bottom">
        <div className={cn('grid gap-1 px-2 py-2', user.role === 'admin' ? 'grid-cols-8' : user.role === 'customer' ? 'grid-cols-4' : 'grid-cols-4')}>
          {navItems.map((item) => {
            const isActive = location.pathname === item.href || (item.href === '/restaurant/more' && ['/restaurant/settings', '/restaurant/payouts', '/restaurant/notifications', '/restaurant/notification-settings', '/restaurant/coin-studio'].some(path => location.pathname.startsWith(path)));
            return (
              <Link
                key={item.href + item.label}
                to={item.href}
                className={cn(
                  'flex flex-col items-center gap-1 px-2 py-2 rounded-lg text-[10px] font-semibold transition-all min-w-0',
                  isActive ? 'text-primary' : 'text-muted-foreground'
                )}
              >
                <div className={cn('p-2 rounded-lg transition-all relative', isActive && 'bg-primary/10')}>
                  {item.icon}
                </div>
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
