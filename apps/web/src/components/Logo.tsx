export function Logo({ small }: { small?: string }) {
  return (
    <span className="logo">
      short<span>cut</span>
      {small ? <small>{small}</small> : null}
    </span>
  );
}
