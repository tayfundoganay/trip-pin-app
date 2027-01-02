const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Ülke adının yanında duran küçük bayrak. Süs amaçlıdır; ad her zaman yanında yazar. */
export default function Flag({ code }: { code: string }) {
  return <img className="flag-mini" src={`${BASE_PATH}/flags/${code.toLowerCase()}.svg`} alt="" loading="lazy" />;
}
