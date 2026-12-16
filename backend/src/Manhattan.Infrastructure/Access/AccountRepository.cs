using Manhattan.Application.Access;
using Manhattan.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Manhattan.Infrastructure.Access;

internal sealed class AccountRepository(ManhattanDbContext db) : IAccountRepository
{
    public Task<Account?> FindAsync(string issuer, string subject, CancellationToken cancellationToken) =>
        db.Accounts.FirstOrDefaultAsync(account => account.Issuer == issuer && account.Subject == subject, cancellationToken);

    public Task<bool> EmailExistsAsync(string email, CancellationToken cancellationToken) =>
        db.Accounts.AnyAsync(account => account.Email == email, cancellationToken);

    public async Task AddAsync(Account account, CancellationToken cancellationToken)
    {
        db.Accounts.Add(account);
        await db.SaveChangesAsync(cancellationToken);
    }
}
