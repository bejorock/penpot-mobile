export class AppError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export const unauthorized = () => new AppError(401, 'Sign in to Penpot to continue.')
