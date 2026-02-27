'use client';

import { Button } from '@/components/ui/button';
import { getStravaAuthUrl } from '@/lib/strava/oauth';

interface StravaLoginButtonProps {
  children?: React.ReactNode;
  variant?: 'default' | 'outline';
  size?: 'default' | 'sm' | 'lg';
}

export default function StravaLoginButton({
  children = 'Connect with Strava',
  variant = 'default',
  size = 'lg',
}: StravaLoginButtonProps) {
  const handleLogin = () => {
    const authUrl = getStravaAuthUrl();
    window.location.href = authUrl;
  };

  return (
    <Button onClick={handleLogin} variant={variant} size={size} className="gap-2">
      <svg
        className="w-5 h-5"
        viewBox="0 0 24 24"
        fill="currentColor"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169" />
      </svg>
      {children}
    </Button>
  );
}
