# Deploy access

`amplify-deploy-policy.json` is the policy the Amplify deploy user needs to
create the app and deploy to it. It is narrow: IAM changes only on roles named
`Amplify-pitlane-*`, `iam:PassRole` only to the Amplify service, S3 only on
`amplify-*` buckets, logs only under `/aws/amplify/*` in `us-east-2`.

## Narrow it after setup

`iam:CreateRole` and `iam:AttachRolePolicy` are needed only while the app's
roles do not exist yet. A caller with them could attach a broader policy to an
`Amplify-pitlane-*` role. Once the app and both environments are created, remove
these from the policy and keep the read, deploy and `PassRole` statements:

- `iam:CreateRole`
- `iam:AttachRolePolicy`
- `iam:TagRole`
- `iam:DetachRolePolicy`

If an environment role is deleted later, restore the policy for that one
deploy, then narrow it again.

## Apply

```sh
aws iam create-policy \
  --policy-name PitlaneAmplifyDeploy \
  --policy-document file://infra/amplify-deploy-policy.json

aws iam attach-user-policy --user-name multi-agent-credentials \
  --policy-arn arn:aws:iam::156041409439:policy/PitlaneAmplifyDeploy
```
