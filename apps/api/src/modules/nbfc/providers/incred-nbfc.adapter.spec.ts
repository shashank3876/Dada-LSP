import { BadRequestException } from '@nestjs/common';
import { IncredNbfcAdapter } from './incred-nbfc.adapter';
import { NbfcService } from '../nbfc.service';
import { ApplicationStatus } from '@dada/contracts';

describe('IncredNbfcAdapter & InCred Webhook Integration (v3.2)', () => {
  let adapter: IncredNbfcAdapter;

  beforeEach(() => {
    process.env.INCRED_MODE = 'sandbox';
    adapter = new IncredNbfcAdapter();
  });

  describe('Formatting helpers', () => {
    it('sanitizes PARTNER_REFERENCE to uppercase alphanumeric <= 20 chars', () => {
      expect(IncredNbfcAdapter.formatPartnerReference('DADA-PL-2026-0042')).toBe('DADAPL20260042');
      expect(IncredNbfcAdapter.formatPartnerReference('A'.repeat(30))).toHaveLength(20);
    });

    it('normalizes ISO YYYY-MM-DD and DD/MM/YYYY dates to DD/MM/YYYY', () => {
      expect(IncredNbfcAdapter.formatDobForIncred('1998-01-12')).toBe('12/01/1998');
      expect(IncredNbfcAdapter.formatDobForIncred('12/01/1998')).toBe('12/01/1998');
      expect(() => IncredNbfcAdapter.formatDobForIncred('invalid-date')).toThrow(BadRequestException);
    });
  });

  describe('Sandbox Offer API Journey', () => {
    it('runs Dedupe -> Init -> Offer -> Poll (DSHPK5987H dual offers) -> Login Link', async () => {
      const dedupe = await adapter.checkDedupe({ mobile: '9876543210', pan: 'DSHPK5987H' });
      expect(dedupe.isAllowed).toBe(true);

      const init = await adapter.initiateApplication({
        mobile: '9876543210',
        firstName: 'Swathi',
        lastName: 'Manthena',
        pan: 'DSHPK5987H',
        dob: '1998-01-12',
        gender: 'F',
        partnerReference: 'DADA-PL-77077',
        netMonthlySalaryInr: 100000,
        pincode: '110001',
      });
      expect(init.applicationId).toMatch(/^SBX.+A$/);
      expect(init.customerId).toMatch(/^SBX.+C$/);
      expect(init.partnerReference).toBe('DADAPL77077');

      const offerReq = await adapter.requestOffer({
        applicationId: init.applicationId,
        bureauConsentGranted: true,
        bureauConsentAt: new Date(),
      });
      expect(offerReq.requestId).toMatch(/^REQ.+DC$/);

      const offerStatus = await adapter.pollOfferUntilSettled(
        init.applicationId,
        offerReq.requestId,
        { sandboxHints: { pan: 'DSHPK5987H', netMonthlySalaryInr: 100000 } },
      );
      expect(offerStatus.status).toBe('COMPLETED');
      expect(offerStatus.offers).toHaveLength(2);
      expect(offerStatus.offers.map((o) => o.TYPE)).toEqual(['PREAPPROVED', 'BANKING']);

      const loginLink = await adapter.generateLoginLink(init.applicationId);
      expect(loginLink.url).toContain('incred.com');
      expect(loginLink.ttlSeconds).toBe(180);
    });

    it('rejects masked PAN and expired (>30d) bureau consent', async () => {
      await expect(
        adapter.initiateApplication({
          mobile: '9876543210',
          firstName: 'Rajesh',
          lastName: 'Kumar',
          pan: 'ABXXXXX4F',
          dob: '1995-05-10',
          gender: 'M',
          partnerReference: 'DADA-PL-1',
          netMonthlySalaryInr: 60000,
          pincode: '202001',
        }),
      ).rejects.toThrow(BadRequestException);

      const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
      await expect(
        adapter.requestOffer({
          applicationId: 'SBX123A',
          bureauConsentGranted: true,
          bureauConsentAt: fortyDaysAgo,
        }),
      ).rejects.toThrow(/older than 30 days/i);
    });

    it('simulates InCred salary rejection when NET_MONTHLY < 15000', async () => {
      const offer = await adapter.getOfferStatus('SBX123A', 'REQ123DC', {
        pan: 'DSHPK5664H',
        netMonthlySalaryInr: 12000,
      });
      expect(offer.status).toBe('REJECTED');
      expect(offer.rejectReason).toBe('Incred Policy Reject');
    });
  });

  describe('NbfcService.processIncredWebhook', () => {
    it('maps loanAmountSelected and safely ignores unknown future events', async () => {
      const mockPrisma: any = {
        idempotencyRecord: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({}),
        },
        webhookEvent: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue({ id: 'wh-1' }),
          update: jest.fn().mockResolvedValue({}),
        },
        loanApplication: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'app-1',
            status: ApplicationStatus.APPROVED,
            nbfcApplicationRef: '5270635132171088A',
            requestedAmountPaise: 50000000,
            approvedAmountPaise: 50000000,
            loan: null,
          }),
          update: jest.fn().mockResolvedValue({}),
        },
      };

      const service = new NbfcService(mockPrisma, adapter);

      const res = await service.processIncredWebhook({
        STATUS: 'INPROGRESS',
        PARTNER_REFERENCE: 'DADAPL300',
        APPLICATION_ID: '5270635132171088A',
        TIMESTAMP: 1712315691598,
        OFFER_TYPE: 'BANKING',
        LOAN_AMOUNT: '500000',
        EVENT: 'loanAmountSelected',
      });

      expect(res.status).toBe('PROCESSED');
      expect(res.mappedStatus).toBe(ApplicationStatus.OFFER_ACCEPTED);
      expect(mockPrisma.loanApplication.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'app-1' },
          data: expect.objectContaining({
            status: ApplicationStatus.OFFER_ACCEPTED,
            approvedAmountPaise: 50000000,
          }),
        }),
      );

      const unknownRes = await service.processIncredWebhook({
        STATUS: 'INPROGRESS',
        APPLICATION_ID: '5270635132171088A',
        TIMESTAMP: 1712315699999,
        EVENT: 'someFutureRevampedEvent',
      });
      expect(unknownRes.status).toBe('IGNORED_UNKNOWN_EVENT');
    });
  });
});
