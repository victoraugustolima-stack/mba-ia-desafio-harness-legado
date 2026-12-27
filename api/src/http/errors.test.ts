import { expect, it } from 'vitest'
import { STATUS_BY_CODE } from './errors'

// Contrato da API: o status de cada código não muda.
it('traduz cada código de erro para o status HTTP', () => {
  expect(STATUS_BY_CODE).toEqual({
    validation_error: 422,
    unauthorized: 401,
    invalid_credentials: 401,
    forbidden: 403,
    not_found: 404,
    email_taken: 409,
    invalid_transition: 409,
    file_too_large: 413,
    unsupported_type: 415,
  })
})
