import { requireOffice } from "@/lib/auth";
import { brand } from "@/lib/brand";
import { OfficeRail } from "./office-rail";
import { officeLinks } from "./office-links";

export async function OfficeShell({
  current,
  children,
}: {
  current: string;
  children: React.ReactNode;
}) {
  const me = await requireOffice();
  const b = await brand();
  return (
    <div className="shell" style={{ "--brand": b.color } as React.CSSProperties}>
      <OfficeRail
        name={b.name}
        showLogo={Boolean(b.attachment || process.env.BRAND_LOGO_PATH)}
        links={officeLinks(me.role, current)}
      />
      <main className="workspace">{children}</main>
    </div>
  );
}
