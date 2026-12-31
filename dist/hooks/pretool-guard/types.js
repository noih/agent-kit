








export function deny(reason        ) {
  return { decision: 'deny'         , reason }
}

export function ask(reason        ) {
  return { decision: 'ask'         , reason }
}
