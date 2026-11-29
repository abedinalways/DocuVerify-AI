import { ArgumentsHost, BadRequestException, HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AllExceptionsFilter } from './all-exceptions.filter';

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  const createHost = () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ method: 'POST', url: '/api/documents/upload' }),
      }),
    } as unknown as ArgumentsHost;
    return { host, status, json };
  };

  it('normalizes HttpException payloads consistently', () => {
    const { host, status, json } = createHost();
    filter.catch(new BadRequestException('Invalid file input'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        message: 'Invalid file input',
        path: '/api/documents/upload',
      }),
    );
  });

  it('maps Prisma P2025 errors to 404 Not Found', () => {
    const { host, status, json } = createHost();
    const prismaError = new Prisma.PrismaClientKnownRequestError('Record missing', {
      code: 'P2025',
      clientVersion: '6.0.0',
    });

    filter.catch(prismaError, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 404,
        error: 'Not Found',
      }),
    );
  });

  it('hides internal details on unknown 500 errors', () => {
    const { host, status, json } = createHost();
    filter.catch(new Error('secret database password leak'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        message: 'An unexpected internal error occurred.',
      }),
    );
  });
});
