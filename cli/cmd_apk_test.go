package main

import "testing"

func TestApkAndTreeSizeLimits(t *testing.T) {
	const mb = 1024 * 1024
	if err := checkApkSize(200 * mb); err != nil {
		t.Errorf("200 MB APK must be accepted: %v", err)
	}
	if err := checkApkSize(200*mb + 1); err == nil {
		t.Error("an APK over 200 MB must be rejected")
	}
	if err := checkTreeSize(700 * mb); err != nil {
		t.Errorf("700 MB tree must be accepted: %v", err)
	}
	if err := checkTreeSize(700*mb + 1); err == nil {
		t.Error("a tree over 700 MB must be rejected")
	}
}
