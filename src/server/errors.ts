/**
 * A business-rule violation whose message is safe to show to the user (pt-BR).
 * Anything else that is thrown is treated as unexpected and shown as a generic error.
 */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "UserFacingError"
  }
}

/** Thrown when a referenced row does not exist OR belongs to another user (indistinguishable). */
export class NotFoundError extends UserFacingError {
  constructor(message = "Não encontramos esse item. Ele pode ter sido excluído.") {
    super(message)
    this.name = "NotFoundError"
  }
}
