/** Let Node load the same modules the browser requests with ?v= cache-busting. */
export async function resolve(specifier, context, nextResolve) {
  const clean = specifier.replace(/\?.*$/, "");
  return nextResolve(clean, context);
}
