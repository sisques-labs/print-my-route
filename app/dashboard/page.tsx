import ActivityList from '@/components/activity/ActivityList';

export default function DashboardPage() {
  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Your Activities</h1>
        <p className="text-muted-foreground">
          Select an activity to create a 3D model
        </p>
      </div>

      <ActivityList />
    </div>
  );
}
