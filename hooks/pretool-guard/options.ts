export const options = new Map([
  ['git', '-C -c --git-dir --work-tree --namespace --config-env --super-prefix --exec-path'],
  ['kubectl', '-n --namespace --context --cluster --kubeconfig --user --server'],
  ['docker', '-H --host --context --config -c'],
  ['compose', '-f --file -p --project-name --profile --project-directory --env-file'],
  ['gsutil', '-o -u -i -p'],
  ['firebase', '-P --project --config --account'],
  ['npm', '--prefix --workspace -w --registry'],
  ['pnpm', '-C --dir --filter'],
])

export function afterOptions(words: string[], index: number, program: string) {
  const values = options.get(program)?.split(' ') ?? []
  while (words[index]?.startsWith('-')) index += values.includes(words[index]) ? 2 : 1
  return index
}
