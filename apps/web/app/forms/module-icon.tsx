import type { FormIconKey } from "@/app/forms/form-icons";

/** The drawing of a module on its tile. Decorative: the tile carries the name. */
export function ModuleIcon({ name }: { name: FormIconKey | "report" }) {
  // Small local pictures of a fixed size: the image optimiser has nothing to add.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="module-icon" src={`/illustrations/modules/${name}.webp`} alt="" width={40} height={40} />;
}
