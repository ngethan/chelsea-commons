if (!process.env.DATABASE_URL?.includes("cc_students_test")) {
	console.error("refusing: DATABASE_URL is not the test copy");
	process.exit(1);
}
