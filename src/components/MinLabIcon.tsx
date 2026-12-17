export function MinLabIcon({ size = 30 }: { size?: number }) {
  return (
    <img
      src={import.meta.env.BASE_URL + "brand/minlab-icon.svg?v=cube2"}
      width={size}
      height={size}
      alt=""
      className="inline-block shrink-0 align-middle"
    />
  );
}
