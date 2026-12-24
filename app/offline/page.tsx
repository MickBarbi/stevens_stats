import { WifiOff } from "lucide-react";
import EmptyState from "@/components/ui/EmptyState";

export const metadata = {
  title: "Offline",
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return (
    <EmptyState icon={WifiOff} title="You're offline" heading>
      {
        "Pages you've opened recently still work from the cache. Reconnect to load anything new."
      }
    </EmptyState>
  );
}
