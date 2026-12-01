<?php

namespace Tests\Feature;

use App\Actions\ComputeInstallmentScheduleAction;
use App\Models\PaymentPlan;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class DemoDataSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_demo_seeder_creates_only_fictional_workflow_records(): void
    {
        $this->seed();

        $this->assertDatabaseCount('users', 5);
        $this->assertDatabaseCount('students', 3);
        $this->assertDatabaseCount('billing_accounts', 3);
        $this->assertDatabaseCount('installments', 12);
        $this->assertDatabaseCount('payment_plans', 3);
        $this->assertDatabaseCount('payment_plan_installments', 7);
        $this->assertDatabaseHas('users', [
            'username' => 'sample.cashier',
            'full_name' => 'Cashier',
            'role' => 'cashier',
        ]);
        $this->assertDatabaseHas('students', [
            'lrn' => '910000000001',
            'full_name' => 'Amara Villanueva (sample)',
        ]);

        $expectedCounts = [
            'Four-installment demo plan' => 5,
            'Full payment demo plan' => 1,
            'Semestral demo plan' => 2,
        ];
        foreach (PaymentPlan::query()->with('installments')->get() as $plan) {
            $this->assertTrue($plan->active);
            $this->assertCount($expectedCounts[$plan->name], (new ComputeInstallmentScheduleAction)->handle(
                $plan, 1_000_000, CarbonImmutable::parse('2026-11-27', 'Asia/Manila'),
            ));
        }

        $this->seed();
        $this->assertDatabaseCount('payment_plans', 3);
        $this->assertDatabaseCount('payment_plan_installments', 7);
    }
}
