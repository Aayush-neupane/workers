import Image from "next/image";
import { photos, servicePhoto } from "@/config/photos";

/**
 * Service photography. Each service gets its own shot where one exists;
 * otherwise its category photo stands in.
 */
export function ServiceImage({
  label,
  serviceSlug,
  categorySlug,
  aspect = "4/3",
  className = "",
  priority = false,
}: {
  label: string;
  serviceSlug?: string;
  categorySlug?: string;
  aspect?: "4/3" | "16/9";
  className?: string;
  priority?: boolean;
}) {
  const ratio = aspect === "16/9" ? "aspect-[16/9]" : "aspect-[4/3]";
  const src = serviceSlug ? servicePhoto(serviceSlug, categorySlug) : photos.hero;

  return (
    <div className={`relative overflow-hidden rounded-card bg-surface-2 ${ratio} ${className}`}>
      <Image
        src={src}
        alt={`${label} service`}
        fill
        priority={priority}
        sizes="(max-width: 767px) 100vw, (max-width: 1200px) 45vw, 560px"
        className="object-cover"
      />
    </div>
  );
}
